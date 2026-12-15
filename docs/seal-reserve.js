// Local arithmetic only. Stored money values use integer micro-GNOT.
const price = 1_000_000
const allocations = [4, 3, 3]

function requireValid(condition) {
  if (!condition) throw Error('Invalid simulation step')
}

export function setPolicy(state, policy) {
  requireValid(policy === 'buy' || policy === 'hold')
  return {...state, policy}
}

export function settle(units, cost, payout=0, policy='buy') {
  requireValid(Array.isArray(units) && units.length === allocations.length)
  requireValid(Number.isSafeInteger(cost) && cost >= 0)
  requireValid(Number.isSafeInteger(payout) && payout >= 0)
  requireValid(payout <= Number.MAX_SAFE_INTEGER - cost)
  const balances = allocations.map((n,i)=>{
    requireValid(Number.isInteger(units[i]) && units[i] >= 0 && units[i] <= n)
    return n - units[i]
  })
  const used = units.reduce((sum,n)=>sum+n,0)
  const proceeds = used * price
  const reserve = Math.floor(Math.max(0, proceeds - (cost + payout)) / 4)
  return setPolicy({balances, used, cost, payout, proceeds, reserve, spent:0, held:0, burned:0},policy)
}

export function repurchase(state, team, quote) {
  requireValid(state.policy === 'buy')
  requireValid(Number.isInteger(team) && state.balances[team] > 0)
  requireValid(Number.isSafeInteger(quote) && quote > 0 && quote <= state.reserve)
  const balances = state.balances.slice()
  balances[team]--
  return {...state, balances, reserve:state.reserve-quote, spent:state.spent+quote, held:state.held+1}
}

export function retire(state) {
  requireValid(state.held > 0)
  return {...state, held:state.held-1, burned:state.burned+1}
}
