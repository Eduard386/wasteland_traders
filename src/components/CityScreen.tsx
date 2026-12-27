import { useContext, useState, useEffect } from 'react';
import { AmbienceContext } from '../context/ambience';
import { useGameStore } from '../state/store';
import GoodItem from './GoodItem';
import { deskView } from '../lib/tripPresentation';
import { travelSuppliesPerDay } from '../lib/travel';
import type { GoodId } from '../lib/types';
import { GOOD_IDS, stockOf, WAREHOUSE_CAPACITY } from '../lib/markets';
import './GoodItem.css';
import './CityScreen.css';

const CityScreen = ({ onDraftChange }: { onDraftChange?: (pending: boolean) => void }) => {
  const state = useGameStore();
  const { doTick, executeTrade, proposeTrade } = state;
  const { world, player } = deskView(state.world, state.player, state.trip);
  const sound = useContext(AmbienceContext);
  const [giveItems, setGiveItems] = useState<Record<GoodId, number>>({} as Record<GoodId, number>);
  const [takeItems, setTakeItems] = useState<Record<GoodId, number>>({} as Record<GoodId, number>);
  const [opacity, setOpacity] = useState(0);
  const hasDraft = Object.keys(giveItems).length > 0 || Object.keys(takeItems).length > 0;
  useEffect(() => {
    onDraftChange?.(hasDraft);
    return () => onDraftChange?.(false);
  }, [hasDraft, onDraftChange]);

  useEffect(() => {
    // Fade in за 1 секунду
    const fadeInTimer = setTimeout(() => {
      setOpacity(1);
    }, 0);

    return () => {
      clearTimeout(fadeInTimer);
    };
  }, []);

  const currentCity = world.cities.find(c => c.id === player.cityId);
  const currentCityState = world.cityStates[player.cityId];
  const stock = currentCityState ? stockOf(currentCityState) : null;
  const marketPile = `${world.seed}:market:${player.cityId}`;
  const inventoryPile = `${world.seed}:inventory`;

  // Вычисляем доступный инвентарь (исключая товары в Give Items)
  const getAvailableInventory = () => {
    const available: Partial<Record<GoodId, number>> = { ...player.inv };

    // Вычитаем товары, которые уже в Give Items
    Object.entries(giveItems).forEach(([goodId, count]) => {
      const good = goodId as GoodId;
      if (available[good]) {
        available[good] = (available[good] || 0) - count;
        if ((available[good] || 0) <= 0) {
          delete available[good];
        }
      }
    });

    return available;
  };



  const canBuyItem = (good: GoodId, count: number) =>
    !!stock && !giveItems[good] && (takeItems[good] ?? 0) + count <= stock[good];
  const canSellItem = (good: GoodId, count: number) =>
    !!stock && !takeItems[good] && stock[good] + (giveItems[good] ?? 0) + count <= WAREHOUSE_CAPACITY;

  const handleMarketItemClick = (goodId: GoodId) => {
    if (canBuyItem(goodId, 1)) {
      sound.playEffect("item-select");
      setTakeItems(prev => ({
        ...prev,
        [goodId]: (prev[goodId] || 0) + 1
      }));
    }
  };

  const handleTakeItemClick = (goodId: GoodId) => {
    sound.playEffect("item-select");
    setTakeItems(prev => {
      const newItems = { ...prev };
      if (newItems[goodId] === 1) {
        delete newItems[goodId];
      } else {
        newItems[goodId]--;
      }
      return newItems;
    });
  };

  const handleInventoryItemClick = (goodId: GoodId) => {
    const available = getAvailableInventory();
    if (available[goodId] && available[goodId] > 0) {
      if (canSellItem(goodId, 1)) {
        sound.playEffect("item-select");
        setGiveItems(prev => ({
          ...prev,
          [goodId]: (prev[goodId] || 0) + 1
        }));
      }
    }
  };

  const handleGiveItemClick = (goodId: GoodId) => {
    sound.playEffect("item-select");
    setGiveItems(prev => {
      const newItems = { ...prev };
      if (newItems[goodId] === 1) {
        delete newItems[goodId];
      } else {
        newItems[goodId]--;
      }
      return newItems;
    });
  };

  const renderMarketItems = () => {
    return GOOD_IDS.map(goodId => {
      const remaining = (stock?.[goodId] ?? 0) - (takeItems[goodId] ?? 0);
      const disabled = !canBuyItem(goodId, 1);
      return (
        <GoodItem key={goodId} goodId={goodId} count={remaining} pile={marketPile}
          isMarket isLimitReached={disabled}
          statusLabel={remaining === 0 ? 'Sold out' : giveItems[goodId] ? 'Already offering this good' : undefined}
          onClick={disabled ? undefined : () => handleMarketItemClick(goodId)} />
      );
    });
  };

  const renderInventoryItems = () => Object.entries(getAvailableInventory())
    .filter(([, count]) => count > 0)
    .map(([id, count]) => {
      const goodId = id as GoodId;
      const full = (stock?.[goodId] ?? 0) + (giveItems[goodId] ?? 0) >= WAREHOUSE_CAPACITY;
      const disabled = !canSellItem(goodId, 1);
      return (
        <GoodItem key={goodId} goodId={goodId} count={count} pile={inventoryPile}
          isLimitReached={disabled} statusLabel={full ? 'Storage full' : takeItems[goodId] ? 'Already taking this good' : undefined}
          onClick={disabled ? undefined : () => handleInventoryItemClick(goodId)} />
      );
    });

  const renderTradeZone = (items: Record<GoodId, number>, onClickHandler: (goodId: GoodId) => void, taking: boolean) => (
    <div className="trade-zone">
      {Object.entries(items).map(([id, count]) => {
        const goodId = id as GoodId;
        return <GoodItem key={id} goodId={goodId} count={count}
          pile={taking ? marketPile : inventoryPile} reverse
          cardOffset={Math.max(0, (taking ? stock?.[goodId] ?? 0 : player.inv[goodId] ?? 0) - count)}
          onClick={() => onClickHandler(goodId)} />;
      })}
    </div>
  );

  if (!currentCity || !currentCityState) {
    return <div>Loading...</div>;
  }

  const isValidTrade = proposeTrade(giveItems, takeItems);

  const handleTrade = () => {
    if (executeTrade(giveItems, takeItems)) {
      sound.playEffect('trade-success');
      setGiveItems({} as Record<GoodId, number>);
      setTakeItems({} as Record<GoodId, number>);
    }
  };

  // Проверяем наличие ресурсов для действий
  const hasWater = (player.inv['water'] || 0) > 0;
  const hasFood = (player.inv['food'] || 0) > 0;
  const hasResources = hasWater || hasFood;

  return (
    <div
      className="city-screen"
      style={{ opacity }}
    >
      <div className="city-content">
        <div className="city-market-area">
          <button
            className={`btn action-btn ${!hasResources ? 'disabled' : ''}`}
            disabled={!hasResources}
            onClick={() => {
              if (doTick()) {
                setGiveItems({} as Record<GoodId, number>);
                setTakeItems({} as Record<GoodId, number>);
              }
            }}
          >
            Wait (1 water or 1 food)
          </button>

          {/* Market Goods (Top Row) */}
          <div className="market-section">
            <h3>Market Goods</h3>
            <div className="items-row">
              {renderMarketItems()}
            </div>
          </div>

        </div>

        {/* The middle of the table holds both sides of the deal. */}
        <div className="city-exchange-area">
          {/* Trade Zones */}
          <div className="trade-zones">
            <div className="trade-zone-container" role="group" aria-label="Goods to take">
              {renderTradeZone(takeItems, handleTakeItemClick, true)}
            </div>
            <div className="trade-zone-container" role="group" aria-label="Goods to give">
              {renderTradeZone(giveItems, handleGiveItemClick, false)}
            </div>
          </div>

          {/* Trade Summary */}
          <div className="trade-summary">
            <button
              className="btn trade-btn"
              type="button"
              aria-label="Barter"
              onClick={handleTrade}
              disabled={!isValidTrade}
            >
              <svg className="handshake-icon" viewBox="0 0 32 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M2 5l5 1 2 2-5 9-3-1zM30 5l-5 1-2 2 5 9 3-1z" />
                <path d="M9 8l3-2c1.2-.8 2.6-.6 4 .2M23 8l-5-2.5a3.2 3.2 0 0 0-3.7.8L11 9.7a2.1 2.1 0 0 0 2.9 3l2.9-2.4 8 6.9" />
                <path d="M5 16l6.7 6a2 2 0 0 0 2.8-2.8l-1.4-1.5M14.5 19.2l.8.8a2 2 0 0 0 2.9-2.8l-1.8-1.8M18.2 17.2l.8.8a2 2 0 0 0 2.8-2.8M21.8 15.2l.9.9a2 2 0 0 0 2.9-2.8M26 16l1-1" />
              </svg>
            </button>
          </div>

        </div>

        {/* Player Goods (Bottom Row) */}
        <div className="inventory-section">
          <h3>Your Goods</h3>
          {travelSuppliesPerDay(player.inv) > 1 && <p className="market-specialty">Heavy cargo: {travelSuppliesPerDay(player.inv)} Food or Water per travel day</p>}
          <div className="items-row">
            {renderInventoryItems()}
          </div>
        </div>


      </div>
    </div>
  );
};

export default CityScreen;
