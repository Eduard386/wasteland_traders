import { useState, useEffect } from 'react';
import { useGameStore } from '../state/store';
import GoodItem from './GoodItem';
import type { GoodId } from '../lib/types';
import { getAllPrices } from '../lib/values';
import { activeDrought, endedDrought, activeWashout, endedWashout } from '../lib/worldEvents';
import { getCityImage } from '../utils/assets';
import './GoodItem.css';
import './CityScreen.css';

const CityScreen = () => {
  const { world, player, doTick, setScreen, executeTrade, proposeTrade } = useGameStore();
  const [giveItems, setGiveItems] = useState<Record<GoodId, number>>({} as Record<GoodId, number>);
  const [takeItems, setTakeItems] = useState<Record<GoodId, number>>({} as Record<GoodId, number>);
  const [opacity, setOpacity] = useState(0);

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
  const prices: Record<GoodId, 1 | 2 | 4> = currentCityState ? getAllPrices(currentCityState.market) : {
    water: 2,
    food: 2,
    fuel: 2,
    ammo: 2,
    scrap: 2,
    medicine: 2
  };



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



  const calculateValue = (items: Record<GoodId, number>) => {
    return Object.entries(items).reduce((total, [good, count]) => {
      return total + (count * (prices[good as GoodId] || 2));
    }, 0);
  };

  // Проверка лимитов торговли
  const tradeLimits = player.tradeLimits || { boughtItems: {}, soldItems: {}, lastCityId: player.cityId };

  const canBuyItem = (goodId: GoodId, count: number) => {
    const currentBought = tradeLimits.boughtItems?.[goodId] || 0;
    const inTakeItems = takeItems[goodId] || 0;
    return currentBought + inTakeItems + count <= 4;
  };

  const canSellItem = (goodId: GoodId, count: number) => {
    const currentSold = tradeLimits.soldItems?.[goodId] || 0;
    const inGiveItems = giveItems[goodId] || 0;
    return currentSold + inGiveItems + count <= 4;
  };

  const isItemBoughtLimitReached = (goodId: GoodId) => {
    const currentBought = tradeLimits.boughtItems?.[goodId] || 0;
    const inTakeItems = takeItems[goodId] || 0;
    return currentBought + inTakeItems >= 4;
  };

  const isItemSoldLimitReached = (goodId: GoodId) => {
    const currentSold = tradeLimits.soldItems?.[goodId] || 0;
    const inGiveItems = giveItems[goodId] || 0;
    return currentSold + inGiveItems >= 4;
  };

  const handleMarketItemClick = (goodId: GoodId) => {
    if (canBuyItem(goodId, 1)) {
      setTakeItems(prev => ({
        ...prev,
        [goodId]: (prev[goodId] || 0) + 1
      }));
    }
  };

  const handleTakeItemClick = (goodId: GoodId) => {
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
        setGiveItems(prev => ({
          ...prev,
          [goodId]: (prev[goodId] || 0) + 1
        }));
      }
    }
  };

  const handleGiveItemClick = (goodId: GoodId) => {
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
    const goods: GoodId[] = ['water', 'food', 'fuel', 'ammo', 'scrap', 'medicine'];
    return goods.map(goodId => {
      const price = prices[goodId] || 2;
      const isCheap = price === 1;
      const isExpensive = price === 4;
      const isLimitReached = isItemBoughtLimitReached(goodId);

      return (
        <GoodItem
          key={goodId}
          goodId={goodId}
          count={0} // 0 означает "бесконечное количество"
          price={price}
          isMarket={true}
          isCheap={isCheap}
          isExpensive={isExpensive}
          isLimitReached={isLimitReached}
          onClick={isLimitReached ? undefined : () => handleMarketItemClick(goodId)}
        />
      );
    });
  };

  const renderInventoryItems = () => {
    const available = getAvailableInventory();
    return Object.entries(available)
      .filter(([, count]) => count > 0)
      .map(([goodId, count]) => {
        const goodIdTyped = goodId as GoodId;
        const price = prices[goodIdTyped] || 2;
        const isCheap = price === 1;
        const isExpensive = price === 4;
        const isLimitReached = isItemSoldLimitReached(goodIdTyped);

        return (
          <GoodItem
            key={goodId}
            goodId={goodIdTyped}
            count={count}
            price={price}
            isMarket={false}
            isCheap={isCheap}
            isExpensive={isExpensive}
            isLimitReached={isLimitReached}
            onClick={isLimitReached ? undefined : () => handleInventoryItemClick(goodIdTyped)}
          />
        );
      });
  };

  const renderTradeZone = (items: Record<GoodId, number>, onClickHandler: (goodId: GoodId) => void) => {
    return (
      <div className="trade-zone">
        {Object.entries(items).map(([goodId, count]) => {
          const price = prices[goodId as GoodId] || 2;
          const isCheap = price === 1;
          const isExpensive = price === 4;

          return (
            <GoodItem
              key={goodId}
              goodId={goodId as GoodId}
              count={count}
              price={price}
              isMarket={false}
              isCheap={isCheap}
              isExpensive={isExpensive}
              onClick={() => onClickHandler(goodId as GoodId)}
            />
          );
        })}
      </div>
    );
  };

  if (!currentCity || !currentCityState) {
    return <div>Loading...</div>;
  }

  const drought = activeDrought(world);
  const ended = endedDrought(world);
  const reportedEvent = drought ?? ended;
  const reportedCity = world.cities.find(city => city.id === reportedEvent?.cityId);

  const giveValue = calculateValue(giveItems);
  const takeValue = calculateValue(takeItems);

  const washout = activeWashout(world);
  const reopened = endedWashout(world);
  const roadEvent = washout ?? reopened;
  const roadNames = roadEvent ? [roadEvent.from, roadEvent.to].map(id => world.cities.find(city => city.id === id)?.name ?? id).join(' — ') : '';
  const isValidTrade = proposeTrade(giveItems, takeItems);
  const feedback = !Object.keys(giveItems).length || !Object.keys(takeItems).length
    ? 'Choose goods to give and take.'
    : giveValue < takeValue ? `Offer ${takeValue - giveValue} more value.`
      : !isValidTrade ? 'Check trade limits and avoid exchanging the same item.' : '';

  const handleTrade = () => {
    if (executeTrade(giveItems, takeItems)) {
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
      {/* Фон города */}
      <div
        className="city-background"
        style={{
          backgroundImage: `url(${getCityImage(currentCity.id)})`
        }}
      >
        <div className="city-overlay">
          {/* Заголовок города */}
          <div className="city-header">
            <h1 className="city-name">{currentCity.name} (Day: {world.tick})</h1>
            <div className="header-buttons">
              <button
                className="btn action-btn"
                onClick={() => setScreen('map')}
              >
                Map
              </button>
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
            </div>
          </div>

          {reportedCity && reportedEvent && (
            <div className={`world-news ${ended ? 'world-news-ended' : ''}`} role="status">
              <strong>{ended ? 'Relief' : 'Drought'} · {reportedCity.name}</strong>
              {' — '}{ended
                ? 'The drought has ended. Market conditions are no longer affected by it.'
                : 'Wells are drying up and crops are failing. Water and food are expensive (value 4). End date unknown.'}
            </div>
          )}

          {roadEvent && (
            <div className={`world-news ${reopened ? 'world-news-ended' : ''}`} role="status">
              <strong>{reopened ? 'Road reopened' : 'Road washed out'} · {roadNames}</strong>
              {' — '}{reopened ? 'Travel is possible again.' : 'Flood damage blocks passage in either direction. Repair time unknown.'}
            </div>
          )}

          {/* Market Goods (Top Row) */}
          <div className="market-section">
            <h3>Market Goods</h3>
            <div className="items-row">
              {renderMarketItems()}
            </div>
          </div>

          {/* Trade Zones */}
          <div className="trade-zones">
            <div className="trade-zone-container">
              <h3 className="trade-zone-title">Take: {calculateValue(takeItems)}</h3>
              {renderTradeZone(takeItems, handleTakeItemClick)}
            </div>
            <div className="trade-zone-container">
              <h3 className="trade-zone-title">Give: {calculateValue(giveItems)}</h3>
              {renderTradeZone(giveItems, handleGiveItemClick)}
            </div>
          </div>

          {/* Trade Summary */}
          <div className="trade-summary">
            <button
              className="btn trade-btn"
              onClick={handleTrade}
              disabled={!isValidTrade}
            >
              Barter
            </button>
            {feedback && <span className="trade-feedback" aria-live="polite">{feedback}</span>}
          </div>

          {/* Player Goods (Bottom Row) */}
          <div className="inventory-section">
            <h3>Your Goods</h3>
            <div className="items-row">
              {renderInventoryItems()}
            </div>
          </div>


        </div>
      </div>
    </div>
  );
};

export default CityScreen;
