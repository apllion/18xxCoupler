import { useState } from 'react'
import { useGameStore } from '../../store/gameStore.js'
import { useUIStore } from '../../store/uiStore.js'
import { useRoleStore } from '../../store/roleStore.js'
import { IconClose } from '../shared/Icons.jsx'

export default function BottomNav() {
  const game = useGameStore((s) => s.game)
  const activeTab = useUIStore((s) => s.activeTab)
  const setActiveTab = useUIStore((s) => s.setActiveTab)
  const [menuOpen, setMenuOpen] = useState(false)

  const hasBeer = game?.beerMarket != null
  const hasPrivates = game?.companies?.length > 0

  const mainTabs = [
    { id: 'overview', label: 'Overview', icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>
      </svg>
    )},
    { id: 'info', label: 'Info', icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
      </svg>
    )},
  ]

  const hasLoans = !!game?.title?.loans
  const hasCards = game?.title?.strategyCards?.length > 0

  const moreItems = [
    { id: 'market', label: 'Stock Market' },
    { id: 'rounds', label: 'Rounds & Turns' },
    ...(hasPrivates ? [{ id: 'privates', label: 'Private Companies' }] : []),
    ...(hasBeer ? [{ id: 'beer', label: 'Beer Market' }] : []),
    ...(hasLoans ? [{ id: 'loanchart', label: 'Loan Chart' }] : []),
    ...(hasCards ? [{ id: 'cards', label: 'Strategy Cards' }] : []),
    { id: 'routes', label: 'Route Calculator' },
    { id: 'endgame', label: 'Endgame Calculator' },
    { id: 'log', label: 'Action Log' },
    { id: '_changeRole', label: 'Change Role' },
  ]

  const isMore = moreItems.some(m => m.id === activeTab)

  return (
    <>
      {/* More menu — slide up */}
      {menuOpen && (
        <div className="fixed inset-0 z-30 flex flex-col justify-end" onClick={() => setMenuOpen(false)}>
          <div className="bg-broker-surface border-t border-broker-border rounded-t-xl shadow-xl pb-14"
            onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center px-4 py-2 border-b border-broker-border">
              <span className="text-sm font-medium text-broker-text">More</span>
              <button onClick={() => setMenuOpen(false)} className="text-broker-text-muted hover:text-broker-text px-2 min-h-[44px] min-w-[44px] flex items-center justify-center"><IconClose className="w-4 h-4" /></button>
            </div>
            <div className="py-1">
              {moreItems.map(item => (
                <button key={item.id}
                  onClick={() => {
                    if (item.id === '_changeRole') { useRoleStore.getState().reset(); return }
                    setActiveTab(item.id); setMenuOpen(false)
                  }}
                  className={`w-full text-left px-4 py-3 text-sm transition-colors ${
                    item.id === '_changeRole'
                      ? 'text-broker-text-muted hover:text-broker-gold hover:bg-broker-surface-hover/50 border-t border-broker-border mt-1'
                      : activeTab === item.id
                        ? 'text-white bg-broker-surface-hover font-medium'
                        : 'text-broker-text-muted hover:text-broker-text hover:bg-broker-surface-hover/50'
                  }`}>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bottom nav — 3 tabs + more */}
      <nav className="fixed bottom-0 left-0 right-0 bg-broker-surface border-t border-broker-border flex z-20">
        {mainTabs.map(tab => (
          <button key={tab.id}
            onClick={() => { setActiveTab(tab.id); setMenuOpen(false) }}
            className={`flex-1 py-1.5 flex flex-col items-center gap-0.5 transition-colors ${
              activeTab === tab.id
                ? 'text-broker-gold'
                : 'text-broker-text-muted hover:text-broker-text'
            }`}>
            {tab.icon}
            <span className="text-[10px]">{tab.label}</span>
          </button>
        ))}
        <button
          onClick={() => setMenuOpen(!menuOpen)}
          className={`flex-1 py-1.5 flex flex-col items-center gap-0.5 transition-colors ${
            isMore || menuOpen
              ? 'text-broker-gold'
              : 'text-broker-text-muted hover:text-broker-text'
          }`}>
          <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>
          </svg>
          <span className="text-[10px]">{isMore ? moreItems.find(m => m.id === activeTab)?.label?.split(' ')[0] || 'More' : 'More'}</span>
        </button>
      </nav>
    </>
  )
}
