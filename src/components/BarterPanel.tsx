import { canEnter } from '../lib/war';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AmbienceContext } from '../context/ambience';
import { gamePhase, useGameStore } from '../state/store';
import GoodItem from './GoodItem';
import TradeHandshake from './TradeHandshake';
import { HANDSHAKE_MS } from '../lib/handshakeVideo';
import { handshakeClip } from '../lib/handshakeAsset';
import { deskView } from '../lib/tripPresentation';
import { travelSuppliesPerDay } from '../lib/travel';
import { useTradeDraft } from '../hooks/useTradeDraft';
import { useCardFlights } from '../hooks/useCardFlights';
import type { GoodId, Inventory } from '../lib/types';
import { GOOD_IDS, stockOf, WAREHOUSE_CAPACITY } from '../lib/markets';
import './GoodItem.css';
import './BarterPanel.css';

const BarterPanel = ({ onDraftChange, manualOpen=true, showWait=true }: { onDraftChange?: (pending: boolean) => void; manualOpen?:boolean; showWait?:boolean }) => {
  const state = useGameStore();
  const { doTick, executeTrade, proposeTrade } = state;
  const { world, player } = deskView(state.world, state.player, state.trip);
  const sound = useContext(AmbienceContext);
  const flight = useCardFlights();
  const [shaking, setShaking] = useState(false);
  const [cooldown, setCooldown] = useState(false);
  const committedDraft = useRef(false);
  const lastBazaarConfirmation=useRef(state.bazaarConfirmation);
  const handshakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inMarket = gamePhase(state) === 'planning' && !state.escortOpen;
  const finishHandshake=useCallback(()=>{
    if(handshakeTimer.current!==null)clearTimeout(handshakeTimer.current);
    handshakeTimer.current=null;
    setShaking(false);
  },[]);
  useEffect(() => () => {
    if (handshakeTimer.current !== null) clearTimeout(handshakeTimer.current);
  }, []);
  const currentCity = world.cities.find(c => c.id === player.cityId);
  const currentCityState = world.cityStates[player.cityId];
  const closed = !canEnter(world,player,player.cityId);
  const stock = currentCityState ? stockOf(currentCityState) : null;
  const marketPile = `${world.seed}:market:${player.cityId}`;
  const inventoryPile = `${world.seed}:inventory`;

  const { giveItems, takeItems, hasDraft, clear, getAvailableInventory, canBuyItem, canSellItem,
    handleMarketItemClick, handleTakeItemClick, handleInventoryItemClick, handleGiveItemClick } =
    useTradeDraft(player.inv, stock, () => sound.playEffect('item-select'));
  useEffect(() => {
    if(!hasDraft)committedDraft.current=false;
    onDraftChange?.(manualOpen&&hasDraft);
    return () => onDraftChange?.(false);
  }, [hasDraft, manualOpen, onDraftChange]);

  // Closing the manual panel discards only a draft, never a committed deal.
  useEffect(()=>{
    if(!manualOpen&&hasDraft){flight.cancel();clear();}
  });

  const renderMarketItems = () => {
    return GOOD_IDS.map(goodId => {
      const remaining = (stock?.[goodId] ?? 0) - (takeItems[goodId] ?? 0);
      const disabled = closed || !canBuyItem(goodId, 1);
      return (
        <GoodItem key={goodId} goodId={goodId} count={remaining} pile={marketPile} zone="market" pending={flight.pending("market",goodId)}
          isMarket isLimitReached={disabled}
          statusLabel={remaining === 0 ? 'Sold out' : giveItems[goodId] ? 'Already offering this good' : undefined}
          onClick={disabled ? undefined : event => flight.move(event,goodId,"take",()=>handleMarketItemClick(goodId))} />
      );
    });
  };

  const renderInventoryItems = () => Object.entries(getAvailableInventory())
    .filter(([, count]) => count > 0)
    .map(([id, count]) => {
      const goodId = id as GoodId;
      const full = (stock?.[goodId] ?? 0) + (giveItems[goodId] ?? 0) >= WAREHOUSE_CAPACITY;
      const disabled = closed || !canSellItem(goodId, 1);
      return (
        <GoodItem key={goodId} goodId={goodId} count={count} pile={inventoryPile} zone="inventory" pending={flight.pending("inventory",goodId)}
          isLimitReached={disabled} statusLabel={full ? 'Storage full' : takeItems[goodId] ? 'Already taking this good' : undefined}
          onClick={disabled ? undefined : event => flight.move(event,goodId,"give",()=>handleInventoryItemClick(goodId))} />
      );
    });

  const renderTradeZone = (items: Inventory, onClickHandler: (goodId: GoodId) => void, taking: boolean) => (
    <div className="trade-zone" data-pile-zone={taking ? "take" : "give"}>
      {Object.entries(items).map(([id, count]) => {
        const goodId = id as GoodId;
        return <GoodItem key={id} goodId={goodId} count={count}
          pile={taking ? marketPile : inventoryPile} reverse zone={taking ? "take" : "give"} pending={flight.pending(taking ? "take" : "give",goodId)}
          cardOffset={Math.max(0, (taking ? stock?.[goodId] ?? 0 : player.inv[goodId] ?? 0) - count)}
          onClick={event => flight.move(event,goodId,taking ? "market" : "inventory",()=>onClickHandler(goodId))} />;
      })}
    </div>
  );

  useEffect(()=>{
    const remaining=state.tradeConfirmedUntil-Date.now();
    setCooldown(remaining>0);
    if(remaining<=0)return;
    const timer=window.setTimeout(()=>setCooldown(false),remaining);
    return ()=>window.clearTimeout(timer);
  },[state.tradeConfirmedUntil]);
  const isValidTrade = proposeTrade(giveItems, takeItems);

  const confirmTrade = (legacyVoice=true) => {
    if(legacyVoice)sound.playEffect('trade-success');
    flight.cancel();
    clear();
    if (!handshakeClip || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Keep the immediate audio/quantity feedback without moving imagery.
      return;
    }
    if(handshakeTimer.current!==null)clearTimeout(handshakeTimer.current);
    setShaking(true);
    handshakeTimer.current = setTimeout(finishHandshake, HANDSHAKE_MS);
  };
  // Both interfaces share the animation. Notebook Deals play their own
  // merchant's confirmation in the click handler, not the legacy voice.
  useEffect(()=>{
    if(lastBazaarConfirmation.current===state.bazaarConfirmation)return;
    const previous=lastBazaarConfirmation.current;
    lastBazaarConfirmation.current=state.bazaarConfirmation;
    if(state.bazaarConfirmation>previous)confirmTrade(false);
  });

  const handleTrade = () => {
    if (committedDraft.current || handshakeTimer.current !== null || !isValidTrade || Date.now()<state.tradeConfirmedUntil) return;
    if (!executeTrade(giveItems, takeItems)) return;
    committedDraft.current=true;
    confirmTrade();
  };

  if (!currentCity || !currentCityState) return <div>Loading...</div>;

  // Проверяем наличие ресурсов для действий
  const hasWater = (player.inv['water'] || 0) > 0;
  const hasFood = (player.inv['food'] || 0) > 0;
  const hasResources = hasWater || hasFood;

  return (
    <div
      className="city-screen" ref={flight.scope}
    >
      {flight.overlay}
      {handshakeClip&&<TradeHandshake clip={handshakeClip} active={shaking&&inMarket} onFinished={finishHandshake} />}
      <div className="handshake-scale-reference" aria-hidden="true" />
      {manualOpen&&<div className="city-content">
        <div className="city-market-area">
          {showWait&&<button
            className={`btn action-btn ${!hasResources ? 'disabled' : ''}`}
            disabled={!hasResources}
            onClick={() => {
              if (doTick()) {
                flight.cancel();
                clear();
              }
            }}
          >
            Wait (1 water or 1 food)
          </button>}

          {/* Market Goods (Top Row) */}
          <div className="market-section">
            <h3>Market Goods</h3>
            {closed && <p className="market-specialty">Hostile faction — market closed to you. Seek safe passage.</p>}
            <div className="items-row" data-pile-zone="market">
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
              className={`btn trade-btn${shaking ? ' is-confirming' : ''}`}
              type="button"
              aria-label="Barter"
              onClick={handleTrade}
              disabled={!isValidTrade || shaking || cooldown}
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
          <div className="items-row" data-pile-zone="inventory">
            {renderInventoryItems()}
          </div>
        </div>


      </div>}
    </div>
  );
};

export default BarterPanel;
