import { useGameStore } from '../state/store';
import { getGuardsVideo } from '../utils/assets';
import { type GoodId } from '../lib/types';
import { getAllPrices } from '../lib/values';
import { getRoad } from '../lib/graph';
import { quoteGuards } from '../lib/travel';
import GoodItem from './GoodItem';
import './GuardsScreen.css';

interface GuardsScreenProps {
    targetCityId: string;
    onDecline: () => void;
    onTurnBack: () => void;
}

const GuardsScreen = ({ targetCityId, onDecline, onTurnBack }: GuardsScreenProps) => {
    const { world, player, startTravel } = useGameStore();
    const target = world.cities.find(c => c.id === targetCityId);
    const road = getRoad(player.cityId, targetCityId, world.roads);
    const market = world.cityStates[player.cityId]?.market;
    const quote = quoteGuards(world, player, targetCityId);
    const prices = market ? getAllPrices(market) : null;

    return (
        <div className="guards-screen" style={{ opacity: 1 }}>
            <video className="guards-video-background" autoPlay loop muted playsInline>
                <source src={getGuardsVideo()} type="video/mp4" />
            </video>
            <div className="guards-content-overlay">
                <h1 className="guards-title">
                    {quote ? 'This is the price for your escort' : 'Not enough cargo to pay for an escort'}
                </h1>
                {quote && prices && road && target ? (
                    <>
                        <p>{target.name} · {road.length} {road.length === 1 ? 'day' : 'days'} · {road.length} Food/Water {road.length === 1 ? 'unit' : 'units'} reserved</p>
                        <p className="guard-risk-quote">Estimated ambush risk: {Math.round(quote.unguardedRisk * 100)}% → {Math.round(quote.risk * 100)}% with escort. Based on known road reports. We can help, but cannot promise a safe road.</p>
                        <div className="guards-payment-items">
                            {Object.entries(quote.items).map(([goodId, count]) => (
                                <GoodItem key={goodId} goodId={goodId as GoodId} count={count}
                                    price={prices[goodId as GoodId]} isCheap={false} isExpensive={false} />
                            ))}
                        </div>
                        <div className="guards-buttons-row">
                            <button className="btn agree-btn" onClick={() => startTravel(targetCityId, true)}>
                                Agree
                            </button>
                            <button className="btn decline-btn" onClick={onDecline}>Decline</button>
                        </div>
                    </>
                ) : (
                    <button className="btn turn-back-btn" onClick={onTurnBack}>Return to map</button>
                )}
            </div>
        </div>
    );
};

export default GuardsScreen;
