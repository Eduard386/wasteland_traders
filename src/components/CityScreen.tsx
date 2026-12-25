import { useState, useEffect } from 'react';
import { useGameStore } from '../state/store';
import GoodItem from './GoodItem';
import { GOODS, type GoodId } from '../lib/types';
import { GOOD_IDS, ECONOMIES, quoteBasket, quoteItem, stockOf, WAREHOUSE_CAPACITY } from '../lib/markets';
import { activeDrought, endedDrought, activeWashout, endedWashout, isRoadClosed } from '../lib/worldEvents';
import { caravanDelayed, cargoSummary } from '../lib/freight';
import { activeRaid, endedRaid } from '../lib/roadThreat';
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
  const stock = currentCityState ? stockOf(currentCityState) : null;
  const tradeValue = (items: Record<GoodId, number>, side: 'buy' | 'sell') =>
    currentCityState ? quoteBasket(currentCityState, items, side) : 0;
  const nextPrice = (good: GoodId, side: 'buy' | 'sell', reserved = 0) =>
    currentCityState ? quoteItem(currentCityState, good, reserved + 1, side) -
      quoteItem(currentCityState, good, reserved, side) : 2;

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
    return GOOD_IDS.map(goodId => {
      const remaining = (stock?.[goodId] ?? 0) - (takeItems[goodId] ?? 0);
      const price = nextPrice(goodId, 'buy', takeItems[goodId] ?? 0);
      const disabled = !canBuyItem(goodId, 1);
      return (
        <GoodItem key={goodId} goodId={goodId} count={remaining} price={price}
          isMarket isLimitReached={disabled}
          quoteLabel={remaining === 0 ? 'Sold out' : `Buy · ${price}`}
          onClick={disabled ? undefined : () => handleMarketItemClick(goodId)} />
      );
    });
  };

  const renderInventoryItems = () => Object.entries(getAvailableInventory())
    .filter(([, count]) => count > 0)
    .map(([id, count]) => {
      const goodId = id as GoodId;
      const price = nextPrice(goodId, 'sell', giveItems[goodId] ?? 0);
      const full = (stock?.[goodId] ?? 0) + (giveItems[goodId] ?? 0) >= WAREHOUSE_CAPACITY;
      const disabled = !canSellItem(goodId, 1);
      return (
        <GoodItem key={goodId} goodId={goodId} count={count} price={price}
          isLimitReached={disabled} quoteLabel={full ? 'Storage full' : `Sell · ${price}`}
          onClick={disabled ? undefined : () => handleInventoryItemClick(goodId)} />
      );
    });

  const renderTradeZone = (items: Record<GoodId, number>, side: 'buy' | 'sell', onClickHandler: (goodId: GoodId) => void) => (
    <div className="trade-zone">
      {Object.entries(items).map(([id, count]) => {
        const goodId = id as GoodId;
        const total = currentCityState ? quoteItem(currentCityState, goodId, count, side) : 0;
        return <GoodItem key={id} goodId={goodId} count={count} price={total / count}
          quoteLabel={`Value · ${total}`} onClick={() => onClickHandler(goodId)} />;
      })}
    </div>
  );

  if (!currentCity || !currentCityState) {
    return <div>Loading...</div>;
  }

  const drought = activeDrought(world);
  const ended = endedDrought(world);
  const reportedEvent = drought ?? ended;
  const reportedCity = world.cities.find(city => city.id === reportedEvent?.cityId);

  const giveValue = tradeValue(giveItems, 'sell');
  const takeValue = tradeValue(takeItems, 'buy');

  const washout = activeWashout(world);
  const reopened = endedWashout(world);
  const roadEvent = washout ?? reopened;
  const roadNames = roadEvent ? [roadEvent.from, roadEvent.to].map(id => world.cities.find(city => city.id === id)?.name ?? id).join(' — ') : '';
  const raid = activeRaid(world) ?? endedRaid(world);
  const raidRoute = raid ? [raid.from, raid.to].map(id => world.cities.find(c => c.id === id)?.name ?? id).join(' — ') : '';
  const loss = [...(world.freightLosses ?? [])].reverse().find(l => l.destination === currentCity.id || l.from === currentCity.id || l.to === currentCity.id);
  const inbound = (world.caravans ?? []).filter(c => c.destination === currentCity.id);
  const delivered = (world.deliveries ?? []).filter(d => d.cityId === currentCity.id);
  const delayed = inbound.filter(c => caravanDelayed(world, c, road => isRoadClosed(world, road))).length;
  const isValidTrade = proposeTrade(giveItems, takeItems);
  const feedback = !Object.keys(giveItems).length || !Object.keys(takeItems).length
    ? 'Choose goods to give and take.'
    : giveValue < takeValue ? `Offer ${takeValue - giveValue} more value.`
      : !isValidTrade ? 'Check stock, storage capacity and selected goods.' : '';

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
                ? 'Rain has returned. Production recovers, but depleted stocks need time to rebuild.'
                : 'Wells are drying up and crops are failing. Water and food reserves are depleted; production is reduced. End date unknown.'}
            </div>
          )}

          {roadEvent && (
            <div className={`world-news ${reopened ? 'world-news-ended' : ''}`} role="status">
              <strong>{reopened ? 'Road reopened' : 'Road washed out'} · {roadNames}</strong>
              {' — '}{reopened ? 'Travel is possible again.' : 'Flood damage blocks passage and may delay freight. Repair time unknown.'}
            </div>
          )}

          {raid && <div className={`world-news ${raid.endsAt === world.tick ? 'world-news-ended' : ''}`} role="status">
            <strong>Road watch · {raidRoute}</strong>{' — '}{raid.endsAt === world.tick ? 'The raiders have moved on.' : 'Travellers report raiders. Convoys and lone traders are at greater risk.'}
          </div>}
          {loss && <div className="world-news" role="status"><strong>Caravan report · Day {loss.tick}</strong>{' — '}{GOODS[loss.good]} ×{loss.quantity} lost on the road to {world.cities.find(c => c.id === loss.to)?.name}. Supplies bound for {world.cities.find(c => c.id === loss.destination)?.name} were reduced.</div>}

          {/* Market Goods (Top Row) */}
          <div className="market-section">
            <h3>Market Goods</h3>
            <span className="market-specialty">Produces: {ECONOMIES[currentCity.id]?.produces.map(good => GOODS[good]).join(', ')} · Needs: {ECONOMIES[currentCity.id]?.needs.map(good => GOODS[good]).join(', ')}</span>
            {(inbound.length > 0 || delivered.length > 0) && (
              <div className="market-freight" aria-live="polite">
                {delivered.length > 0 && <span>Delivered today: <strong>{cargoSummary(delivered)}</strong></span>}
                {inbound.length > 0 && <span>Incoming: <strong>{cargoSummary(inbound)}</strong>{delayed > 0 && <span className="freight-delay"> · {delayed} delayed</span>}</span>}
              </div>
            )}
            <div className="items-row">
              {renderMarketItems()}
            </div>
          </div>

          {/* Trade Zones */}
          <div className="trade-zones">
            <div className="trade-zone-container">
              <h3 className="trade-zone-title">Take: {takeValue}</h3>
              {renderTradeZone(takeItems, 'buy', handleTakeItemClick)}
            </div>
            <div className="trade-zone-container">
              <h3 className="trade-zone-title">Give: {giveValue}</h3>
              {renderTradeZone(giveItems, 'sell', handleGiveItemClick)}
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
