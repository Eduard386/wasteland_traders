import { useContext, useState, useEffect } from 'react';
import { AmbienceContext } from '../context/ambience';
import { useGameStore } from '../state/store';
import GoodItem from './GoodItem';
import { deskView } from '../lib/tripPresentation';
import { travelSuppliesPerDay } from '../lib/travel';
import { GOODS, type GoodId } from '../lib/types';
import { GOOD_IDS, ECONOMIES, quoteItem, stockOf, WAREHOUSE_CAPACITY } from '../lib/markets';
import { activeDrought, endedDrought } from '../lib/worldEvents';
import { knownCaravans } from '../lib/radio';
import { activeEpidemic, endedEpidemic } from '../lib/epidemic';
import { activeHarvest, endedHarvest } from '../lib/harvest';
import { activeFire, endedFire } from '../lib/fire';
import { activeBreakdown, endedBreakdown } from '../lib/industry';
import { SETTLEMENTS } from '../lib/ambience';
import { getCityImage } from '../utils/assets';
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
      const price = nextPrice(goodId, 'buy', takeItems[goodId] ?? 0);
      const disabled = !canBuyItem(goodId, 1);
      return (
        <GoodItem key={goodId} goodId={goodId} count={remaining} price={price}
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
      const price = nextPrice(goodId, 'sell', giveItems[goodId] ?? 0);
      const full = (stock?.[goodId] ?? 0) + (giveItems[goodId] ?? 0) >= WAREHOUSE_CAPACITY;
      const disabled = !canSellItem(goodId, 1);
      return (
        <GoodItem key={goodId} goodId={goodId} count={count} price={price}
          isLimitReached={disabled} statusLabel={full ? 'Storage full' : takeItems[goodId] ? 'Already taking this good' : undefined}
          onClick={disabled ? undefined : () => handleInventoryItemClick(goodId)} />
      );
    });

  const renderTradeZone = (items: Record<GoodId, number>, side: 'buy' | 'sell', onClickHandler: (goodId: GoodId) => void) => (
    <div className="trade-zone">
      {Object.entries(items).map(([id, count]) => {
        const goodId = id as GoodId;
        const total = currentCityState ? quoteItem(currentCityState, goodId, count, side) : 0;
        return <GoodItem key={id} goodId={goodId} count={count} price={total / count}
          onClick={() => onClickHandler(goodId)} />;
      })}
    </div>
  );

  if (!currentCity || !currentCityState) {
    return <div>Loading...</div>;
  }

  const drought = activeDrought(world, currentCity.id);
  const relief = endedDrought(world);
  const ended = relief?.cityId === currentCity.id ? relief : undefined;
  const reportedEvent = drought ?? ended;
  const reportedCity = world.cities.find(city => city.id === reportedEvent?.cityId);

  const failure = activeBreakdown(world, currentCity.id);
  const recovered = endedBreakdown(world, currentCity.id);
  const outbreak = activeEpidemic(world, currentCity.id);
  const reliefFromSickness = endedEpidemic(world, currentCity.id);

  const harvest = activeHarvest(world, currentCity.id);
  const harvestEnd = endedHarvest(world, currentCity.id);
  const harvestConstraint = { drought: 'Drought prevents the extra harvest.', fire: 'The burning food warehouse cannot safely accept extra crops.', labour: 'Not enough healthy workers for the full harvest.', water: 'Water reserves are too low. Traders can bring more water.', storage: 'Warehouse space limits the extra harvest.' };
  const fire = activeFire(world, currentCity.id);
  const fireRelief = endedFire(world, currentCity.id);

  const inbound = knownCaravans(world, player).filter(c => c.to === currentCity.id);
  const delivered = (world.deliveries ?? []).filter(d => d.cityId === currentCity.id);
  const goodsNamed = (items: {good: GoodId}[]) => [...new Set(items.map(c => GOODS[c.good]))].join(', ');
  const isValidTrade = proposeTrade(giveItems, takeItems);
  const feedback = !Object.keys(giveItems).length || !Object.keys(takeItems).length
    ? 'Choose goods to give and take.'
    : !isValidTrade ? 'The trader won’t accept this offer.' : '';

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
      {/* Фон города */}
      <div
        className={`city-background ${harvest && harvest.lastYield && harvest.lastYield.food > 0 ? "city-harvest" : ""} ${outbreak ? "city-sickness" : ""} ${outbreak && outbreak.severity >= 4 ? "city-sickness-severe" : ""} ${fire ? "city-fire" : ""}`}
        style={{
          backgroundImage: `url(${getCityImage(currentCity.id)})`
        }}
      >
        <div className="city-overlay">
          {/* Заголовок города */}
          <div className="city-header">
            <h1 className="city-name">{currentCity.name}</h1>
            <p className="city-landmark">{SETTLEMENTS[currentCity.id]?.landmark}</p>
            <div className="header-buttons">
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

          {(failure || recovered) && <div className={`world-news workshop-news ${recovered ? 'world-news-ended' : ''}`} role="status">
            <strong>{failure ? `Workshop silent · ${GOODS[failure.good]} production halted` : `Workshop running · ${GOODS[recovered!.good]}`}</strong>
            <span>{failure ? failure.remainingParts > 0
              ? `Mechanics need Scrap ×${failure.remainingParts} more. Traders can sell scrap here; supplies will be installed over the coming days.`
              : 'Replacement parts have been installed. Mechanics are rebuilding the machinery; exports are suspended until repairs are complete.'
              : 'The machinery is working again. Production and exports can recover as stocks rebuild.'}</span>
          </div>}

          {(outbreak || reliefFromSickness) && <div className={`world-news clinic-news ${reliefFromSickness ? 'world-news-ended' : ''}`} role="status">
            <strong>{outbreak ? `Clinic overwhelmed · ${outbreak.severity >= 4 ? 'Severe outbreak' : 'Outbreak'}` : 'Clinic quiet again'}</strong>
            <span>{outbreak ? 'Shutters are closed. Workers are absent; local output is reduced.' : 'Workers are returning. Empty shelves will take time to refill.'}</span>
            {outbreak && <span>Clinic needs Medicine ×2 each day · {outbreak.startsAt === world.tick ? 'New cases reported' : `Last treatment: ${outbreak.treatedToday}/2 supplied`} · Stock: {stock?.medicine ?? 0}. Traders can supply the clinic through barter.</span>}
          </div>}

          {(fire || fireRelief) && <div className={`world-news fire-news ${fireRelief ? 'world-news-ended' : ''}`} role="status">
            <strong>{fire ? 'Warehouse burning' : 'Fire extinguished'} · {(fire ?? fireRelief)!.goods.map(g => GOODS[g]).join(', ')}</strong>
            <span>Destroyed: {(fire ?? fireRelief)!.goods.map(g => `${GOODS[g]} ×${(fire ?? fireRelief)!.destroyed[g] ?? 0}`).join(', ')}.</span>
            <span>{fire
              ? `Fire crews need Water ×${fire.remainingWater} more · Stock: ${stock?.water ?? 0}. Until contained, supplies keep burning and exports stop. Sell water here to help.`
              : 'The fire is out, but lost supplies must be replaced through production and imports.'}</span>
          </div>}

          {(harvest || harvestEnd) && <div className="world-news harvest-news" role="status">
            <strong>{harvest ? 'Good harvest window' : 'Harvest season ends'}</strong>
            {harvest ? <>
              <span>Extra food stored today: {harvest.lastYield?.food ?? 0} · Water used: {harvest.lastYield?.water ?? 0}.</span>
              {harvest.lastYield?.constraint && <span>{harvestConstraint[harvest.lastYield.constraint]}</span>}
            </> : <span>Ordinary production resumes. Unsold food remains available; caravans continue their journeys.</span>}
          </div>}

          {/* Market Goods (Top Row) */}
          <div className="market-section">
            <h3>Market Goods</h3>
            <span className="market-specialty">Produces: {ECONOMIES[currentCity.id]?.produces.map(good => good === failure?.good ? `${GOODS[good]} (offline)` : outbreak ? `${GOODS[good]} (reduced)` : GOODS[good]).join(', ')} · Needs: {ECONOMIES[currentCity.id]?.needs.map(good => GOODS[good]).join(', ')}</span>
            {(inbound.length > 0 || delivered.length > 0) && (
              <div className="market-freight" aria-live="polite">
                {delivered.length > 0 && <span>Warehouse received: <strong>{goodsNamed(delivered)}</strong></span>}
                {inbound.length > 0 && <span>Reported inbound: <strong>{goodsNamed(inbound)}</strong> · Arrival unconfirmed</span>}
              </div>
            )}
            <div className="items-row">
              {renderMarketItems()}
            </div>
          </div>

          {/* Trade Zones */}
          <div className="trade-zones">
            <div className="trade-zone-container">
              <h3 className="trade-zone-title">TAKE</h3>
              {renderTradeZone(takeItems, 'buy', handleTakeItemClick)}
            </div>
            <div className="trade-zone-container">
              <h3 className="trade-zone-title">GIVE</h3>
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
            {hasDraft && <button type="button" className="clear-trade" onClick={() => {
              setGiveItems({} as Record<GoodId, number>);
              setTakeItems({} as Record<GoodId, number>);
            }}>Clear offer</button>}
            {feedback && <span className="trade-feedback" aria-live="polite">{feedback}</span>}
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
    </div>
  );
};

export default CityScreen;
